import { supabase } from '../lib/supabase';

export interface ProjectData {
  objects: Record<string, any>;
  rootObjects: string[];
  settings: any;
  assets: any[];
  scenes?: Record<string, any>;
  activeSceneId?: string;
  publishedHtml?: string;
}

export class SupabaseService {
  /**
   * Check if Supabase is fully configured and connected.
   */
  static isConfigured(): boolean {
    return !!supabase;
  }

  /**
   * Persists project configuration (including assets and objects with transform matrices/asset URLs) to Supabase.
   */
  static async saveProject(projectId: string, projectName: string, projectData: ProjectData): Promise<void> {
    if (!supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { error } = await supabase.from('projects').upsert([
      {
        id: projectId,
        name: projectName,
        data: projectData,
        updated_at: new Date().toISOString()
      }
    ]);

    if (error) {
      console.error('Supabase saveProject error:', error);
      throw error;
    }
  }

  /**
   * Fetches project configuration from Supabase.
   */
  static async loadProject(projectId: string): Promise<ProjectData | null> {
    if (!supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { data, error } = await supabase
      .from('projects')
      .select('data')
      .eq('id', projectId)
      .single();

    if (error) {
      console.error('Supabase loadProject error:', error);
      throw error;
    }

    return data?.data as ProjectData || null;
  }

  /**
   * Deletes a project and optionally cleans up its referenced assets from Supabase storage.
   */
  static async deleteProject(projectId: string, projectName: string, assetUrls: string[] = []): Promise<void> {
    if (!supabase) {
      throw new Error('Supabase is not configured.');
    }

    // 1. Delete from database
    const { error: dbError } = await supabase
      .from('projects')
      .delete()
      .eq('id', projectId);

    if (dbError) {
      // Fallback: Try deleting by name if id matches or doesn't work (for backwards compatibility)
      const { error: dbErrorByName } = await supabase
        .from('projects')
        .delete()
        .eq('name', projectName);
      
      if (dbErrorByName) {
        console.error('Supabase deleteProject error:', dbErrorByName);
        throw dbErrorByName;
      }
    }

    // 2. Clean up assets from storage if provided
    if (assetUrls.length > 0) {
      const pathsToRemove: string[] = [];
      assetUrls.forEach((url) => {
        if (url && url.includes('/storage/v1/object/public/assets/')) {
          const path = url.split('/storage/v1/object/public/assets/')[1];
          if (path) pathsToRemove.push(path);
        }
      });

      if (pathsToRemove.length > 0) {
        try {
          const { error: storageError } = await supabase.storage
            .from('assets')
            .remove(pathsToRemove);
          if (storageError) {
            console.warn('Supabase storage asset cleanup warning:', storageError);
          }
        } catch (err) {
          console.error('Supabase storage asset cleanup error:', err);
        }
      }
    }
  }

  /**
   * Uploads an asset file to Supabase storage.
   */
  static async uploadAsset(file: File, projectName: string): Promise<string> {
    if (!supabase) {
      throw new Error('Supabase is not configured.');
    }

    const sanitizedProjectName = projectName.replace(/[^a-z0-9]/gi, '-').toLowerCase() || 'default-project';
    const filePath = `${sanitizedProjectName}/${Date.now()}_${file.name}`;
    
    const { error } = await supabase.storage
      .from('assets')
      .upload(filePath, file);

    if (error) {
      console.error('Supabase uploadAsset error:', error);
      throw error;
    }

    const { data: publicData } = supabase.storage
      .from('assets')
      .getPublicUrl(filePath);

    if (!publicData?.publicUrl) {
      throw new Error('Failed to generate public URL for uploaded asset.');
    }

    return publicData.publicUrl;
  }

  /**
   * Verifies that a published WebAR URL responds with HTTP 200 HTML containing an AR scene.
   */
  static async verifyPublishedUrl(url: string): Promise<{ ok: boolean; status: number; reason?: string }> {
    try {
      const response = await fetch(url, { method: 'GET', cache: 'no-store' });
      if (!response.ok) {
        return { ok: false, status: response.status, reason: `HTTP ${response.status} from ${url}` };
      }
      const ct = (response.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('text/html')) {
        return { ok: false, status: response.status, reason: `Unexpected content-type: ${ct || 'unknown'}` };
      }
      const html = await response.text();
      if (!html.includes('<a-scene') && !html.includes('aframe')) {
        return { ok: false, status: response.status, reason: 'Published route did not serve compiled WebAR scene HTML' };
      }
      return { ok: true, status: response.status };
    } catch (err: any) {
      return { ok: false, status: 0, reason: err?.message || 'Network verification failed' };
    }
  }

  /**
   * Publishes the compiled HTML to the backend (disk + SQLite), backs up project & HTML in Supabase when configured,
   * and verifies the resulting live URL responds with HTTP 200 WebAR HTML.
   */
  static async publishProject(
    projectId: string,
    projectName: string,
    projectData: ProjectData,
    htmlContent: string
  ): Promise<{ url: string; publishedProjectId: string; supabaseSynced: boolean; verified: boolean }> {
    let supabaseSynced = false;
    let supabaseError: string | null = null;

    // 1. Back up full project + compiled HTML in Supabase if configured
    if (supabase) {
      try {
        await this.saveProject(projectId, projectName, {
          ...projectData,
          publishedHtml: htmlContent,
        });
        supabaseSynced = true;
      } catch (err: any) {
        supabaseError = err?.message || 'Supabase backup failed';
        console.warn('Supabase publish backup warning:', supabaseError);
      }
    }

    // 2. Publish to backend server (writes disk cache + SQLite published_experiences)
    const response = await fetch('/api/publish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: projectId, html: htmlContent })
    });

    if (!response.ok) {
      let serverMsg = `Server publish failed (${response.status})`;
      try {
        const errBody = await response.json();
        if (errBody?.error) serverMsg = errBody.error;
      } catch {
        // Ignore parse error
      }
      if (supabaseSynced) {
        throw new Error(`${serverMsg} (Project snapshot was backed up to Supabase, but live edge route could not be written.)`);
      }
      throw new Error(serverMsg);
    }

    const payload = await response.json();
    const publishedPath = payload?.url || `/s/${projectId}`;
    const url = `${window.location.origin}${publishedPath}`;

    // 3. Live HTTP 200 HTML verification check
    const verification = await this.verifyPublishedUrl(url);
    if (!verification.ok) {
      throw new Error(`Published link verification failed: ${verification.reason || `HTTP ${verification.status}`}`);
    }

    return {
      url,
      publishedProjectId: projectId,
      supabaseSynced,
      verified: true,
    };
  }
}
