import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/require-auth.js';
import { getGithubToken } from '../users/user.service.js';
import { listAdminRepos, listCollaborators } from './github.client.js';

export const githubRouter = Router();

githubRouter.use(requireAuth);

/** Repos for the trigger's repository picker. */
githubRouter.get('/repos', async (req, res) => {
  const token = await getGithubToken(req.userId!);
  res.json(await listAdminRepos(token));
});

const RepoParams = z.object({
  owner: z.string().regex(/^[A-Za-z0-9_.-]+$/),
  name: z.string().regex(/^[A-Za-z0-9_.-]+$/),
});

/** Collaborators of a repo, for the reviewer picker. GitHub decides whether the user may see them. */
githubRouter.get('/repos/:owner/:name/collaborators', async (req, res) => {
  const { owner, name } = RepoParams.parse(req.params);
  const token = await getGithubToken(req.userId!);
  res.json(await listCollaborators(token, `${owner}/${name}`));
});
