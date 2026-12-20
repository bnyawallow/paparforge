import express from 'express';
import path from 'path';
import { registerApiRoutes } from '../src/server/apiApp.js';

const app = express();
const paparDir = path.join('/tmp', 'papar_data', 'papar');

registerApiRoutes(app, paparDir);

export default app;
