import { handleSchedule } from "@vercel/schedules";
import { runBackupAndDailyReport } from "@/lib/backup-runner";
import { getISTDateString } from "@/lib/format";

export const dynamic = "force-dynamic";

export const POST = handleSchedule(async (metadata) => {
  const reportDate = getISTDateString(metadata.scheduledAt);
  const result = await runBackupAndDailyReport({
    triggerType: "scheduled",
    executionId: metadata.executionId,
    reportDate,
    sendEmail: true,
  });

  console.log(
    `[daily-store-report] executionId=${metadata.executionId} date=${reportDate} alreadyRan=${result.alreadyRan} detail="${result.emailDetail}"`
  );
});
