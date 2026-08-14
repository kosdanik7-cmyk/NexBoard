export const EMPTY_SHARE_SETTINGS = Object.freeze({
  permission: "view",
  protectWithCode: false,
  expiresAt: null,
  visitorLimit: null,
  allowedEmailDomains: [],
  requestGuestIdentity: false,
  discloseTitleBeforeAuth: false,
  allowDownload: false,
  allowCopy: false,
  allowPrint: false,
  presentationOnly: false,
  contactOwnerMessage: "",
  portalBranding: {},
  reviewSettings: {},
});

const objectValue = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};

/**
 * Maps the server's AdminShareDto to the only fields an owner is allowed to edit.
 * Computed/read-only fields such as enabled, visibility, id, url, code,
 * accessVersion, visitCount and updatedAt are deliberately not copied.
 */
export function shareDtoToEditableSettings(dto) {
  const source = objectValue(dto);
  return {
    permission: ["view", "comment", "review", "approval"].includes(source.permission) ? source.permission : EMPTY_SHARE_SETTINGS.permission,
    protectWithCode: Boolean(source.protected),
    expiresAt: typeof source.expiresAt === "string" ? source.expiresAt : null,
    visitorLimit: Number.isInteger(source.visitorLimit) && source.visitorLimit > 0 ? source.visitorLimit : null,
    allowedEmailDomains: Array.isArray(source.allowedEmailDomains) ? source.allowedEmailDomains.filter((value) => typeof value === "string") : [],
    requestGuestIdentity: Boolean(source.requestGuestIdentity),
    discloseTitleBeforeAuth: Boolean(source.discloseTitleBeforeAuth),
    allowDownload: Boolean(source.allowDownload),
    allowCopy: Boolean(source.allowCopy),
    allowPrint: Boolean(source.allowPrint),
    presentationOnly: Boolean(source.presentationOnly),
    contactOwnerMessage: typeof source.contactOwnerMessage === "string" ? source.contactOwnerMessage : "",
    portalBranding: { ...objectValue(source.portalBranding) },
    reviewSettings: { ...objectValue(source.reviewSettings) },
  };
}

/**
 * Serialises editable state into the strict ShareConfigurationInput contract.
 * This is intentionally an allow-list rather than an object spread.
 */
export function toShareConfigurationInput(draft) {
  const source = objectValue(draft);
  const editable = shareDtoToEditableSettings({
    permission: source.permission,
    protected: source.protectWithCode,
    expiresAt: source.expiresAt,
    visitorLimit: source.visitorLimit,
    allowedEmailDomains: source.allowedEmailDomains,
    requestGuestIdentity: source.requestGuestIdentity,
    discloseTitleBeforeAuth: source.discloseTitleBeforeAuth,
    allowDownload: source.allowDownload,
    allowCopy: source.allowCopy,
    allowPrint: source.allowPrint,
    presentationOnly: source.presentationOnly,
    contactOwnerMessage: source.contactOwnerMessage,
    portalBranding: source.portalBranding,
    reviewSettings: source.reviewSettings,
  });
  return editable;
}
