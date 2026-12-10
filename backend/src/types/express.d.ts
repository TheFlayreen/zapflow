declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth: id of the signed-in user. */
      userId?: string;
    }
  }
}

export {};
