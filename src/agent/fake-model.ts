import type { SarvamAI } from "sarvamai";
import { vi } from "vitest";
import { completeWithSarvam } from "./sarvam";

/** Made-up model replies for tests that mock `completeWithSarvam`. Each call queues one reply. */
function reply(message: object, finish_reason: string) {
  vi.mocked(completeWithSarvam).mockResolvedValueOnce({ choices: [{ finish_reason, message: { role: "assistant", ...message } }] } as unknown as SarvamAI.CreateChatCompletionV2Response);
}

export function modelCalls(...calls: [tool: string, inputs: object][]) {
  const tool_calls = calls.map(([name, inputs], i) => ({ id: `call-${i}`, type: "function", function: { name, arguments: JSON.stringify(inputs) } }));
  reply({ tool_calls }, "tool_calls");
}

export function modelSays(content: string) {
  reply({ content }, "stop");
}
