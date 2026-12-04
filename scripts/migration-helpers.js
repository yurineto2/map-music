'use strict';

const STRING_LIMITS = {
  nome: 80, nomeUsuario: 40, instrumento: 60, profileId: 8,
  foto: 700000, bannerFoto: 700000, bannerUrl: 2048, banner: 700000
};
const NUMBER_LIMITS = {
  fotoOffX: [-100000, 100000], fotoOffY: [-100000, 100000],
  fotoPosX: [0, 100], fotoPosY: [0, 100], fotoZoom: [0, 1000],
  bannerOffX: [-100000, 100000], bannerOffY: [-100000, 100000],
  bannerPosX: [0, 100], bannerPosY: [0, 100], bannerZoom: [0, 1000]
};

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

function validatePublicProfileSource(source) {
  const data = source && typeof source === 'object' && !Array.isArray(source) ? source : {};
  const issues = [];
  const hasIdentity = ['nome', 'nomeUsuario', 'profileId'].some(k =>
    typeof data[k] === 'string' && data[k].trim().length > 0
  );
  if (!hasIdentity) issues.push('missing_public_identity');

  for (const [field, max] of Object.entries(STRING_LIMITS)) {
    if (!(field in data) || data[field] === null) continue;
    if (typeof data[field] !== 'string') issues.push('invalid_type:' + field);
    else if (data[field].length > max) issues.push('too_long:' + field);
  }
  for (const [field, range] of Object.entries(NUMBER_LIMITS)) {
    if (!(field in data) || data[field] === null) continue;
    if (typeof data[field] !== 'number' || !Number.isFinite(data[field])) {
      issues.push('invalid_type:' + field);
    } else if (data[field] < range[0] || data[field] > range[1]) {
      issues.push('out_of_range:' + field);
    }
  }
  if (typeof data.nomeLower !== 'undefined' && data.nomeLower !== null &&
      (typeof data.nomeLower !== 'string' || data.nomeLower.length > 80)) {
    issues.push('invalid_nomeLower');
  }
  return { valid: issues.length === 0, issues };
}

function validateSocialLink(value) {
  if (typeof value !== 'string' || !value.trim()) return { valid: true, normalized: '' };
  try {
    const candidate = /^https:\/\//i.test(value.trim()) ? value.trim() : 'https://' + value.trim();
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password ||
        parsed.href.length > 2048 || /\s/.test(value.trim())) {
      return { valid: false, normalized: '' };
    }
    return { valid: true, normalized: parsed.href };
  } catch (_) {
    return { valid: false, normalized: '' };
  }
}

function validateApplyGate(options, env = process.env) {
  if (!options || !options.apply) return { allowed: true };
  if (options.project !== 'map-music-eb8aa') return { allowed: false, reason: 'explicit_project_required' };
  if (!options.confirmBackup) return { allowed: false, reason: 'backup_confirmation_required' };
  if (typeof options.backupReference !== 'string' || options.backupReference.trim().length < 8) {
    return { allowed: false, reason: 'backup_reference_required' };
  }
  if (env.MAP_MUSIC_ALLOW_PRODUCTION_MIGRATION !== 'I_UNDERSTAND_PRODUCTION_WRITES') {
    return { allowed: false, reason: 'production_write_kill_switch' };
  }
  for (const key of ['GCLOUD_PROJECT', 'GOOGLE_CLOUD_PROJECT']) {
    if (env[key] && env[key] !== 'map-music-eb8aa') {
      return { allowed: false, reason: 'environment_project_mismatch' };
    }
  }
  // Bloqueio temporário: o script ainda grava em lotes durante a leitura.
  // Uma falha tardia pode deixar migração parcial; APPLY só será reativado
  // após implementar plano completo, verificação de consistência e rollback.
  return { allowed: false, reason: 'apply_temporarily_disabled_until_preflight_and_rollback' };
}


function createProfileAuditAccumulator() {
  const state = {
    scanned: 0, eligible: 0, invalid: 0, linksValid: 0, linksInvalid: 0,
    issueCounts: Object.create(null),
    profileIds: new Map(),
    usernames: new Map()
  };

  function addCount(map, value) {
    if (typeof value !== 'string' || !value.trim()) return;
    const key = value.trim().toLowerCase();
    map.set(key, (map.get(key) || 0) + 1);
  }

  return {
    add(uid, source) {
      state.scanned++;
      const validation = validatePublicProfileSource(source);
      const link = validateSocialLink(source && source.link);
      if (validation.valid) state.eligible++;
      else {
        state.invalid++;
        for (const issue of validation.issues) {
          state.issueCounts[issue] = (state.issueCounts[issue] || 0) + 1;
        }
      }
      if (link.valid && link.normalized) state.linksValid++;
      else if (!link.valid) state.linksInvalid++;
      if (source && typeof source === 'object') {
        addCount(state.profileIds, source.profileId);
        addCount(state.usernames, source.nomeUsuario);
      }
      return { valid: validation.valid, issues: validation.issues, link };
    },
    report() {
      const duplicateKeys = map => Array.from(map.values()).filter(count => count > 1).length;
      return {
        scanned: state.scanned,
        eligible: state.eligible,
        invalid: state.invalid,
        linksValid: state.linksValid,
        linksInvalid: state.linksInvalid,
        duplicateProfileIds: duplicateKeys(state.profileIds),
        duplicateUsernames: duplicateKeys(state.usernames),
        issueCounts: { ...state.issueCounts }
      };
    }
  };
}

module.exports = {
  createProfileAuditAccumulator,
  inferLegacyOwnerUid,
  validatePublicProfileSource,
  validateSocialLink,
  validateApplyGate
};
