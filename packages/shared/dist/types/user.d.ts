export type UserRole = 'admin' | 'user';
export interface User {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    createdAt: Date;
    updatedAt: Date;
}
export interface AuthTokenPayload {
    sub: string;
    email: string;
    role: UserRole;
    iat: number;
    exp: number;
}
