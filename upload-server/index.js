import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { rateLimit } from "express-rate-limit";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { createRouteHandler, createUploadthing } from "uploadthing/express";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();
dotenv.config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), "../.env"),
});

const isProduction = process.env.ENVIRONMENT === "production";
const clerkIssuer = (process.env.CLERK_ISSUER || "").replace(/\/+$/, "");
const clerkJwksUrl = process.env.CLERK_JWKS_URL;
const allowedParties = new Set(
  (process.env.CLERK_AUTHORIZED_PARTIES || "")
    .split(",")
    .map((party) => party.trim())
    .filter(Boolean),
);
const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);
const approvedEmployers = new Set(
  (process.env.EMPLOYER_CLERK_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean),
);
const requireMfa =
  (process.env.CLERK_REQUIRE_MFA || (isProduction ? "true" : "false")) === "true";

if (
  isProduction &&
  (!clerkIssuer ||
    !clerkJwksUrl ||
    !allowedParties.size ||
    !allowedOrigins.size ||
    !process.env.UPLOADTHING_SECRET ||
    !process.env.UPLOADTHING_APP_ID ||
    !requireMfa)
) {
  throw new Error("Production authentication, CORS, MFA, and UploadThing settings are required.");
}

const clerkJwks = clerkJwksUrl
  ? createRemoteJWKSet(new URL(clerkJwksUrl))
  : null;
const app = express();
const f = createUploadthing();
const uploadWindows = new Map();
const allowedFileTypes = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
]);
const maximumSizes = {
  "image/png": 4 * 1024 * 1024,
  "image/jpeg": 4 * 1024 * 1024,
  "image/webp": 4 * 1024 * 1024,
  "application/pdf": 8 * 1024 * 1024,
};

function consumeUploadQuota(userId) {
  const now = Date.now();
  const windowStart = now - 60_000;
  const timestamps = (uploadWindows.get(userId) || []).filter(
    (timestamp) => timestamp > windowStart,
  );
  if (timestamps.length >= 10) {
    uploadWindows.set(userId, timestamps);
    return false;
  }
  timestamps.push(now);
  uploadWindows.set(userId, timestamps);

  if (uploadWindows.size > 10_000) {
    for (const [id, entries] of uploadWindows) {
      if (entries.length === 0 || entries[entries.length - 1] <= windowStart) {
        uploadWindows.delete(id);
      }
    }
  }
  return true;
}

async function authenticateEmployer(req) {
  if (!clerkJwks || !clerkIssuer) {
    throw new Error("Upload authentication is not configured.");
  }

  const authorization = req.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw new Error("Employer authentication is required.");
  }

  const { payload } = await jwtVerify(match[1], clerkJwks, {
    issuer: clerkIssuer,
    algorithms: ["RS256"],
    requiredClaims: ["sub", "exp", "iat"],
  });
  if (
    typeof payload.sub !== "string" ||
    !payload.azp ||
    !allowedParties.has(String(payload.azp))
  ) {
    throw new Error("Employer authentication is required.");
  }

  if (requireMfa) {
    const factorAges = payload.fva;
    if (
      !Array.isArray(factorAges) ||
      typeof factorAges[1] !== "number" ||
      !Number.isInteger(factorAges[1]) ||
      factorAges[1] < 0
    ) {
      throw new Error("Multi-factor authentication is required.");
    }
  }

  if (!approvedEmployers.has(payload.sub)) {
    throw new Error("Employer access requires approval.");
  }
  if (!consumeUploadQuota(payload.sub)) {
    throw new Error("Upload rate limit exceeded.");
  }
  return payload.sub;
}

app.use(
  cors({
    origin(origin, callback) {
      callback(null, !origin || allowedOrigins.has(origin));
    },
    credentials: false,
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: [
      "Authorization",
      "Content-Type",
      "X-UploadThing-Version",
      "X-UploadThing-Package",
      "X-UploadThing-Fe",
      "b3",
      "traceparent",
    ],
  }),
);
app.use(
  "/api/uploadthing",
  rateLimit({
    windowMs: 60_000,
    limit: 200,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
);
app.get("/health", (_req, res) => res.json({ status: "ok" }));

const uploadRouter = {
  challengeAttachment: f({
    "image/png": {
      maxFileSize: "4MB",
      maxFileCount: 4,
      contentDisposition: "attachment",
    },
    "image/jpeg": {
      maxFileSize: "4MB",
      maxFileCount: 4,
      contentDisposition: "attachment",
    },
    "image/webp": {
      maxFileSize: "4MB",
      maxFileCount: 4,
      contentDisposition: "attachment",
    },
    "application/pdf": {
      maxFileSize: "8MB",
      maxFileCount: 2,
      contentDisposition: "attachment",
    },
  })
    .middleware(async ({ req, files }) => {
      const uploaderId = await authenticateEmployer(req);
      if (!files.length || files.length > 6) {
        throw new Error("Select no more than six files.");
      }

      const counts = new Map();
      for (const file of files) {
        if (
          !allowedFileTypes.has(file.type) ||
          file.size > maximumSizes[file.type] ||
          file.name.length > 255 ||
          /[\u0000-\u001f]/.test(file.name)
        ) {
          throw new Error("Unsupported or invalid attachment.");
        }
        counts.set(file.type, (counts.get(file.type) || 0) + 1);
      }
      if (
        [...counts].some(([type, count]) =>
          type === "application/pdf" ? count > 2 : count > 4,
        )
      ) {
        throw new Error("File count exceeds the allowed limit.");
      }
      return { uploaderId };
    })
    .onUploadComplete(async () => undefined),
};

app.use(
  "/api/uploadthing",
  createRouteHandler({
    router: uploadRouter,
    config: {
      uploadthingSecret: process.env.UPLOADTHING_SECRET,
      uploadthingId: process.env.UPLOADTHING_APP_ID,
    },
  }),
);

const port = Number(process.env.PORT || 3001);
app.listen(port, () => {
  console.log(`UploadThing service listening on port ${port}`);
});
