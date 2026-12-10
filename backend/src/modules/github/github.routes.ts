import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth.js';
import { getGithubToken } from '../users/user.service.js';
import { listAdminRepos } from './github.client.js';

export const githubRouter = Router();

githubRouter.use(requireAuth);

/** Repos for the trigger's repository picker. */
githubRouter.get('/repos', async (req, res) => {
  const token = await getGithubToken(req.userId!);
  res.json(await listAdminRepos(token));
});
