// SPDX-License-Identifier: MIT
/** How synthetic records are recognised, so that they are never taken for real ones. */
import User from "../models/userModel.js";
import { escapeRegex } from "../utils/validation.js";

// ".example" is reserved, so these addresses can't belong to anyone.
export const SYNTHETIC_DOMAIN = "synthetic.example";
// Accounts made before that domain was used
const OLD_DOMAIN = "demo.edu";

/** Matches the accounts of one dataset, or of all. */
export const syntheticEmailPattern = (namespace) =>
  new RegExp(
    `^${namespace ? escapeRegex(namespace) : ".+"}-(teacher|student)-\\d+@(${[
      SYNTHETIC_DOMAIN,
      OLD_DOMAIN,
    ]
      .map(escapeRegex)
      .join("|")})$`,
    "i",
  );

/** Ids of all accounts of generated datasets and of the demo. */
export const findSyntheticUserIds = async () => {
  const users = await User.find({
    $or: [{ email: syntheticEmailPattern() }, { email: /@demo\.example$/i }],
  })
    .select("_id")
    .lean();
  return new Set(users.map((user) => String(user._id)));
};

/** Whether an event is generated, or belongs to a generated student who used the site. */
export const isSyntheticEvent = (event, syntheticUserIds = new Set()) =>
  Boolean(
    event.metadata?.synthetic ||
    event.metadata?.demo ||
    syntheticUserIds.has(String(event.student)),
  );
