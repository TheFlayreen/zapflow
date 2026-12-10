import { Router } from 'express';
import { APPS } from './catalog.js';

export const appsRouter = Router();

appsRouter.get('/', (_req, res) => {
  res.json(APPS);
});
