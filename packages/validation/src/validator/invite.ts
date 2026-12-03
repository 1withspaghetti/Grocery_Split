import z from "zod";

export const code = z.string().regex(/^[0-9a-zA-Z]{6,6}$/, "Invalid Invite Code");
