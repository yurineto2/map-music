'use strict';

function inferLegacyOwnerUid(documentId, validUserIds) {
  if (typeof documentId !== 'string' || !validUserIds || typeof validUserIds[Symbol.iterator] !== 'function') {
    return { ownerUid: '', ambiguous: false };
  }

  const candidates = Array.from(validUserIds).filter(uid =>
    typeof uid === 'string' && uid.length > 0 && documentId.startsWith(uid + '_')
  );

  if (candidates.length !== 1) {
    return { ownerUid: '', ambiguous: candidates.length > 1 };
  }

  return { ownerUid: candidates[0], ambiguous: false };
}

module.exports = { inferLegacyOwnerUid };
