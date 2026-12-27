declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        name: string;
        email: string;
        role: string;
        status: string;
        organizationId: string | null;
        organizationName: string | null;
        permissions: readonly string[];
      };
    }
  }
}

export {};
