// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Message, User } from "@/server/db/types";

const mocks = vi.hoisted(() => ({ save: vi.fn(), refresh: vi.fn() }));
vi.mock("@/server/actions/conversations", () => ({ addInternalNoteAction: mocks.save }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/components/i18n/i18n-provider", () => ({ useI18n: () => ({ language: "ar" }) }));
vi.mock("@/components/i18n/localized-tree", () => ({ LocalizedTree: ({ children }: { children: unknown }) => children }));
import { InternalNotes } from "@/components/inbox/internal-notes";

const users = [{ id: "u", name: "Author" }] as User[];
const note = (id: string, text: string, createdAt: string): Message => ({ id, text, createdAt, conversationId: "a", organizationId: "org", kind: "note", direction: "outgoing", delivery: "received", authorId: "u" });
const view = (id: string, messages: Message[] = []) => createElement(InternalNotes, { key: id, conversationId: id, messages, users });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
describe("internal notes", () => {
  it("rejects empty input and keeps the draft on failure", async () => {
    mocks.save.mockResolvedValueOnce({ ok: false });
    render(view("a"));
    const input = screen.getByLabelText("ملاحظة داخلية");
    const button = screen.getByRole("button", { name: "حفظ الملاحظة" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.change(input, { target: { value: "First note" } });
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("تعذر"));
    expect((input as HTMLTextAreaElement).value).toBe("First note");
  });
  it("shows persisted notes in order and resets drafts on conversation switch", async () => {
    mocks.save.mockResolvedValueOnce({ ok: true });
    const messages = [note("2", "Second", "2026-12-21T12:00:00Z"), note("1", "First", "2026-12-21T11:00:00Z")];
    const { rerender } = render(view("a", messages));
    expect(screen.getAllByText(/First|Second/).map(node => node.textContent)).toEqual(["First", "Second"]);
    fireEvent.change(screen.getByLabelText("ملاحظة داخلية"), { target: { value: "Draft" } });
    rerender(view("b", messages));
    expect((screen.getByLabelText("ملاحظة داخلية") as HTMLTextAreaElement).value).toBe("");
    fireEvent.change(screen.getByLabelText("ملاحظة داخلية"), { target: { value: "For B" } });
    fireEvent.click(screen.getByRole("button", { name: "حفظ الملاحظة" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith("b", "For B"));
    expect(mocks.refresh).toHaveBeenCalled();
  });
});
