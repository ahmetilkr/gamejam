import { createHash, randomBytes } from "node:crypto";

/** 256 bit rastgele belirteç. Veritabanına yalnızca özeti yazılır. */
export const createSecretToken = () => randomBytes(32).toString("base64url");
export const hashSecretToken = (token: string) => createHash("sha256").update(token).digest("hex");
