import { describe, expect, it } from "vitest";
import { mergeAttachFiles } from "./attach-file-merge";

const saved = (id: string, extra = {}) => ({ id, storagePath: `https://files/${id}`, realName: `${id}.pdf`, isDelete: false, ...extra });
const added = (name: string, extra = {}) => ({ id: `uploaded-${name}`, storagePath: "", realName: `${name}.pdf`, isDelete: false, ...extra });

describe("mergeAttachFiles", () => {
    it("shows the saved files when nothing was changed", () => {
        expect(mergeAttachFiles([saved("a")], [])).toEqual([saved("a")]);
    });

    it("keeps files that were added but not saved, after the saved ones", () => {
        expect(mergeAttachFiles([saved("a")], [added("new")])).toEqual([saved("a"), added("new")]);
    });

    it("keeps an unsaved deletion", () => {
        expect(mergeAttachFiles([saved("a")], [saved("a", { isDelete: true })])).toEqual([saved("a", { isDelete: true })]);
    });

    it("takes the rest of a saved file from the server", () => {
        expect(mergeAttachFiles([saved("a", { realName: "server.pdf" })], [saved("a", { realName: "old.pdf" })])).toEqual([
            saved("a", { realName: "server.pdf" }),
        ]);
    });

    it("drops a saved file that the server no longer has", () => {
        expect(mergeAttachFiles([], [saved("a", { isDelete: true })])).toEqual([]);
    });

    it("does not repeat an added file once the server has it, matched by path", () => {
        const uploaded = added("new", { storagePath: "https://files/b", realName: "local.pdf" });
        expect(mergeAttachFiles([saved("b")], [uploaded])).toEqual([saved("b")]);
    });

    it("does not repeat an added file once the server has it, matched by file name", () => {
        const uploaded = added("new", { storagePath: "https://files/old-link", realName: "b.pdf" });
        expect(mergeAttachFiles([saved("b")], [uploaded])).toEqual([saved("b")]);
    });

    it("keeps a pending file even when a saved file has the same name", () => {
        const pending = added("new", { realName: "a.pdf" });
        expect(mergeAttachFiles([saved("a")], [pending])).toEqual([saved("a"), pending]);
    });

    it("gives the same result when applied again", () => {
        const once = mergeAttachFiles([saved("a")], [saved("a", { isDelete: true }), added("new")]);
        expect(mergeAttachFiles([saved("a")], once)).toEqual(once);
    });
});
