import { type JWTPayload } from "jose";
export interface AuthPayload extends JWTPayload {
    sub: string;
    sid: string;
    exp: number;
    email?: string;
    name?: string;
}
export declare class JwtVerificationError extends Error {
    constructor(message: string);
}
export interface JWTVerifierConfig {
    jwksUrl: string;
    issuer: string;
    audience: string;
}
export declare function createJWTVerifier(config: JWTVerifierConfig): (token: string) => Promise<AuthPayload>;
export declare function verifyJWT(token: string): Promise<AuthPayload>;
//# sourceMappingURL=jwt.d.ts.map