import { randomBytes } from "node:crypto";

const JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function createJoinCode(bytes = randomBytes(10)) {
  let code = "";
  const acceptedByteLimit = 256 - (256 % JOIN_CODE_ALPHABET.length);
  const candidates = [...bytes];
  while (code.length < 10) {
    if (candidates.length === 0) candidates.push(...randomBytes(16));
    const byte = candidates.shift();
    if (byte >= acceptedByteLimit) continue;
    code += JOIN_CODE_ALPHABET[byte % JOIN_CODE_ALPHABET.length];
  }
  return code;
}

export function toSectionPayload(section) {
  return {
    id: section._id.toString(),
    college: section.college,
    branch: section.branch,
    semester: section.semester,
    name: section.name,
    joinCode: section.joinCode,
    memberCount: section.memberIds.length,
    peerCheckEnabled: section.peerCheckEnabled,
  };
}
