import "fastify";

declare module "fastify" {
  interface FastifyRequest {
    auth: {
      userId: string;
      email: string;
      accessToken: string;
      status: string;
      aal: "aal1" | "aal2";
      issuedAt: number;
    };
    rawBody?: Buffer;
    admin?: { role: string; mfaRequired: boolean };
  }
}
