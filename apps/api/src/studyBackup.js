import { StudyData } from "./models.js";

export async function saveStudyBackupIfCurrent({
  userId,
  data,
  expectedUpdatedAt,
  enableSync = false,
  requireSyncEnabled = false,
  model = StudyData,
}) {
  const update = { userId, schemaVersion: data.schemaVersion, data };
  if (enableSync) update.syncEnabled = true;
  if (requireSyncEnabled) {
    const current = await model.findOne({ userId }).select("syncEnabled schemaVersion updatedAt").lean();
    if (!current?.syncEnabled) return { saved: false, reason: "sync-disabled", current };
  }
  if (expectedUpdatedAt === null) {
    if (requireSyncEnabled) return { saved: false, reason: "sync-disabled", current: null };
    try {
      const created = await model.create(update);
      return { saved: true, backup: { schemaVersion: created.schemaVersion, updatedAt: created.updatedAt } };
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }
  } else {
    const currentTimestamp = new Date(expectedUpdatedAt);
    const filter = { userId, updatedAt: currentTimestamp };
    if (requireSyncEnabled) filter.syncEnabled = true;
    const saved = await model.findOneAndUpdate(
      filter,
      { $set: update },
      { new: true, runValidators: true },
    ).select("schemaVersion updatedAt").lean();
    if (saved) return { saved: true, backup: { schemaVersion: saved.schemaVersion, updatedAt: saved.updatedAt } };
  }

  const current = await model.findOne({ userId }).select("schemaVersion syncEnabled updatedAt").lean();
  if (requireSyncEnabled && !current?.syncEnabled) return { saved: false, reason: "sync-disabled", current };
  return {
    saved: false,
    current: current ? { schemaVersion: current.schemaVersion, updatedAt: current.updatedAt } : null,
  };
}
