/**
 * File: uploadthing.ts
 * Description: This file is part of the Skillora project frontend.
 * It contains the implementation for uploadthing.
 * Added as requested to provide basic documentation for every code file.
 */
import { generateUploadButton, generateUploadDropzone } from "@uploadthing/react";
const uploadthingUrl = import.meta.env.VITE_UPLOADTHING_API_URL?.trim();

if (import.meta.env.PROD && !uploadthingUrl) {
  throw new Error("VITE_UPLOADTHING_API_URL must be configured for production.");
}

// Match the challengeAttachment router exposed by upload-server.
export type OurFileRouter = {
  challengeAttachment: {
    input: never;
    output: { uploaderId: string };
  };
};

export const UploadButton = generateUploadButton({
  url: uploadthingUrl || "http://localhost:3001/api/uploadthing",
});

export const UploadDropzone = generateUploadDropzone({
  url: uploadthingUrl || "http://localhost:3001/api/uploadthing",
});
