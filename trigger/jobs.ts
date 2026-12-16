import { schedules, task } from "@trigger.dev/sdk";
import { pollYouTubeComments } from "@/server/channels/youtube/poll";
import { runEvaluationSuite } from "@/server/ai/evaluations/scenarios";
import { readStore } from "@/server/db/repository";

export const youtubeCommentPolling = schedules.task({
  id: "youtube-comment-polling",
  cron: "*/10 * * * *",
  retry: { maxAttempts: 3 },
  run: async () => pollYouTubeComments(),
});

export const evaluationRunner = task({
  id: "agent-evaluation-runner",
  retry: { maxAttempts: 2 },
  run: async (payload: { agentVersionId: string }) => {
    const store = await readStore();
    const version = store.agentVersions.find((item) => item.id === payload.agentVersionId);
    if (!version) throw new Error("Agent version not found");
    const results = runEvaluationSuite(store.listings, { ...store.organization, playbook: version.playbook });
    return { score: Math.round(results.filter((item) => item.passed).length / results.length * 100), results };
  },
});
