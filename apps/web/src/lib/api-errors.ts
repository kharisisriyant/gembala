import i18next from "i18next"

// The API speaks English (domain exceptions + zod issues). This turns those
// messages into the UI language in one place, so every `toast.error(err.message)`
// is localized without each call site knowing about it. Unknown messages pass
// through unchanged.

// Zod issue shape as nestjs-zod returns it in `errors[]`.
export type ApiIssue = {
  code?: string
  message?: string
  path?: (string | number)[]
  minimum?: number
  maximum?: number
  type?: string
  validation?: string
  inclusive?: boolean
}

const t = (key: string, params?: Record<string, unknown>) => i18next.t(key, { ns: "errors", ...params })

// English domain messages -> errors:domain.* keys. Captured groups become {{a}}, {{b}}.
const DOMAIN: [RegExp, string][] = [
  [/^invalid email or password$/i, "invalidCredentials"],
  [/^current password is incorrect$/i, "currentPasswordIncorrect"],
  [/^this account has no password yet/i, "noPasswordYet"],
  [/^too many (requests|authentication attempts)$/i, "tooManyRequests"],
  [/^an account with this email already exists$|^this email already has an account$/i, "emailTaken"],
  [/^invalid or expired (invite|token|reset link)$|^invalid, expired, or already used organization invite$/i, "linkInvalid"],
  [/^end must be after start$/i, "endAfterStart"],
  [/^`from` must not be after `to`$/i, "endAfterStart"],
  [/^(room|asset) already booked for "(.+)" at that time$/i, "resourceBookedFor"],
  [/^(room|asset) already booked( at that time)?$/i, "resourceBooked"],
  [/^(room|asset) "(.+)" is not active$/i, "resourceInactive"],
  [/^(room|asset) has upcoming bookings/i, "resourceHasUpcoming"],
  [/^(room|asset) has booking history/i, "resourceHasHistory"],
  [/^this booking follows its event/i, "bookingFollowsEvent"],
  [/^you can only change your own bookings$/i, "bookingNotYours"],
  [/^only an approver can approve or reject/i, "bookingApproverOnly"],
  [/^a \w+ booking cannot become \w+$/i, "bookingStatusMove"],
  [/^this booking was just changed/i, "bookingChanged"],
  [/^borrower name is required$/i, "borrowerRequired"],
  [/^unknown tag\(s\): (.+)$/i, "unknownTags"],
  [/^unknown tag: (.+)$/i, "unknownTags"],
  [/^tag "(.+)" already exists$/i, "tagExists"],
  [/^tag "(.+)" is the scope tag of group "(.+)"/i, "tagIsGroupScope"],
  [/^cannot move a tag under its own subtree$/i, "tagCycle"],
  [/^member tags must include at least one tag in your scope$/i, "memberTagsOutOfScope"],
  [/^(member|this group) is outside your scope$/i, "outsideScope"],
  [/^assignee cannot see this member$/i, "assigneeCannotSee"],
  [/^a (role|course|stage) with this name already exists$/i, "nameExists"],
  [/^the Admin role can't be (edited|deleted)$/i, "adminRoleLocked"],
  [/^an organization must keep at least one Admin$/i, "keepOneAdmin"],
  [/^you can't (invite someone with|assign) a role you don't have access to grant$/i, "roleNotGrantable"],
  [/^member is already in this stage$/i, "alreadyInStage"],
  [/^member is already enrolled in this course$/i, "alreadyEnrolled"],
  [/^course has enrollments and cannot be deleted$/i, "courseHasEnrollments"],
  [/^closed requests cannot be edited; reopen first$/i, "requestClosed"],
  [/^request is already open$/i, "requestAlreadyOpen"],
  [/^request is already closed$/i, "requestAlreadyClosed"],
  [/^only the author can edit a note$/i, "noteAuthorOnly"],
  [/^a member cannot be both present and excused$/i, "presentAndExcused"],
  [/^this service has already started$|^responses for this service are closed$/i, "serviceClosed"],
  [/^(the )?email could not be sent$/i, "emailNotSent"],
  [/^Google Calendar is not connected$/i, "googleNotConnected"],
  [/^Google access was revoked/i, "googleRevoked"],
  [/^missing permission: (.+)$|^admin (only|access required)$/i, "forbidden"],
  [/not found$/i, "notFound"],
]

const titleCase = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

export function localizeMessage(message: string): string {
  for (const [re, key] of DOMAIN) {
    const m = message.match(re)
    if (!m) continue
    const [, a = "", b = ""] = m
    // The first capture is often the resource type; give it a translated label.
    const resource = /^(room|asset)$/i.test(a) ? t(`resource.${a.toLowerCase()}`) : a
    return t(`domain.${key}`, { a: resource, b, defaultValue: message })
  }
  return titleCase(message)
}

// "endAt" -> errors:fields.endAt, falling back to the raw key.
function fieldLabel(path: ApiIssue["path"]): string | null {
  const key = path?.filter((p) => typeof p === "string").at(-1)
  if (!key) return null
  return t(`fields.${key}`, { defaultValue: key })
}

const sizeKind = (type?: string) => (type === "string" || type === "array" ? type : "number")

export function localizeIssue(issue: ApiIssue): string {
  // Refinements carry their own English message, which already names the problem.
  if (issue.code === "custom" && issue.message) return localizeMessage(issue.message)

  let text: string
  switch (issue.code) {
    case "too_small": {
      const kind = sizeKind(issue.type)
      if (kind === "string" && issue.minimum === 1) text = t("zod.required")
      else if (kind === "number") text = t(issue.inclusive ? "zod.tooSmall.numberMin" : "zod.tooSmall.numberAbove", { min: issue.minimum })
      else text = t(`zod.tooSmall.${kind}`, { count: issue.minimum })
      break
    }
    case "too_big": {
      const kind = sizeKind(issue.type)
      text = kind === "number" ? t("zod.tooBig.number", { max: issue.maximum }) : t(`zod.tooBig.${kind}`, { count: issue.maximum })
      break
    }
    case "invalid_string":
      text = t(`zod.invalidString.${issue.validation ?? "other"}`, { defaultValue: t("zod.invalid") })
      break
    case "invalid_type":
      text = t("zod.required")
      break
    default:
      text = t("zod.invalid")
  }
  const field = fieldLabel(issue.path)
  return field ? `${field}: ${text}` : text
}
