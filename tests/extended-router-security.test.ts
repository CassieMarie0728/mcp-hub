import { describe, expect, it } from "vitest";
import { appRouter } from "../server/routers";
import type { TrpcContext } from "../server/_core/context";

function createPublicContext(): TrpcContext {
  return {
    user: null,
    req: {
      protocol: "https",
      headers: {},
      hostname: "localhost",
    } as any,
    res: {} as any,
  };
}

describe("Extended Router Security", () => {
  const ctx = createPublicContext();
  const caller = appRouter.createCaller(ctx);

  describe("Workflows Router", () => {
    it("denies access to list workflows for unauthenticated users", async () => {
      // @ts-ignore - workflows might not be in the type yet
      await expect(caller.workflows.list()).rejects.toThrow();
    });

    it("denies access to create workflow for unauthenticated users", async () => {
      // @ts-ignore
      await expect(caller.workflows.create({ name: "test" })).rejects.toThrow();
    });
  });

  describe("Templates Router", () => {
    it("denies access to cloneTemplate for unauthenticated users", async () => {
      // @ts-ignore
      await expect(caller.templates.cloneTemplate({
        templateId: "github-to-slack-001",
        newName: "cloned",
      })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });

    it("validates clone input for an authenticated caller", async () => {
      const authenticated = appRouter.createCaller({
        ...ctx,
        user: {
          id: 1, openId: "sample-user", email: "sample@example.com",
          name: "Sample User", loginMethod: "manus", role: "user",
          createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date(),
        },
      });
      await expect(authenticated.templates.cloneTemplate({ templateId: "missing", newName: "copy" }))
        .rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(authenticated.templates.cloneTemplate({ templateId: "github-to-slack-001", newName: " " }))
        .rejects.toMatchObject({ code: "BAD_REQUEST" });
      const clone = await authenticated.templates.cloneTemplate({
        templateId: "github-to-slack-001", newName: " copy ",
      });
      expect(clone.name).toBe("copy");
    });

    it("returns NOT_FOUND for an unknown template", async () => {
      await expect(caller.templates.getTemplate({ templateId: "non-existent-template-id" }))
        .rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("rejects invalid template IDs and search inputs", async () => {
      await expect(caller.templates.getTemplate({ templateId: " " }))
        .rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(caller.templates.getTemplate({ templateId: "a".repeat(129) }))
        .rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(caller.templates.searchTemplates({ category: "invalid-category" as never }))
        .rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(caller.templates.getTemplatesByCategory({ category: "invalid-category" as never }))
        .rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(caller.templates.searchTemplates({ tags: Array(21).fill("tag") }))
        .rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(caller.templates.searchTemplates({ searchText: "x".repeat(257) }))
        .rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("returns a known public template after trimming the ID", async () => {
      const template = await caller.templates.getTemplate({ templateId: " github-to-slack-001 " });
      expect(template.id).toBe("github-to-slack-001");
    });

    it("allows access to getAllTemplates (public)", async () => {
        // @ts-ignore
        const result = await caller.templates.getAllTemplates();
        expect(result).toBeDefined();
    });
  });
});
