import { Section } from "./models.js";
import { createJoinCode } from "./sectionRules.js";

const idString = (value) => value?.toString?.() ?? String(value ?? "");

export function planSectionCleanup(section, userId, nextJoinCode = createJoinCode()) {
  const deletingId = idString(userId);
  const members = Array.isArray(section.memberIds) ? section.memberIds : [];
  const remainingMembers = members.filter((memberId) => idString(memberId) !== deletingId);
  const wasCreator = idString(section.createdBy) === deletingId;

  if (remainingMembers.length === 0) return { action: "delete" };
  if (wasCreator) {
    return {
      action: "transfer",
      memberIds: remainingMembers,
      createdBy: remainingMembers[0],
      joinCode: nextJoinCode,
    };
  }
  if (remainingMembers.length !== members.length) return { action: "remove-member", memberIds: remainingMembers };
  return { action: "unchanged" };
}

export async function removeUserFromSections(userId) {
  const userKey = idString(userId);
  const sections = await Section.find({ $or: [{ memberIds: userId }, { createdBy: userId }] })
    .select("_id memberIds createdBy")
    .lean();
  const summary = { removedMemberships: 0, transferredOwnership: 0, deletedEmptySections: 0 };

  for (const section of sections) {
    const plan = planSectionCleanup(section, userKey);
    if (plan.action === "unchanged") continue;
    const matchingMemberCount = section.memberIds.length;
    const baseFilter = {
      _id: section._id,
      $and: [
        { memberIds: userId },
        { memberIds: { $size: matchingMemberCount } },
      ],
    };

    if (plan.action === "delete") {
      const result = await Section.deleteOne(baseFilter);
      if (result.deletedCount) summary.deletedEmptySections += 1;
      continue;
    }

    if (plan.action === "transfer") {
      baseFilter.createdBy = userId;
      const result = await Section.updateOne(baseFilter, {
        $pull: { memberIds: userId },
        $set: { createdBy: plan.createdBy, joinCode: plan.joinCode },
      });
      if (result.modifiedCount) {
        summary.transferredOwnership += 1;
        summary.removedMemberships += 1;
      }
      continue;
    }

    const result = await Section.updateOne(baseFilter, { $pull: { memberIds: userId } });
    if (result.modifiedCount) summary.removedMemberships += 1;
  }

  const leftover = await Section.exists({ $or: [{ memberIds: userId }, { createdBy: userId }] });
  if (leftover) throw new Error("Could not remove the account from all section records.");
  return summary;
}
