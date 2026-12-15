import { lazy } from "react";

import { I18N_NAMESPACE } from "@/hooks/useTranslation";
import { mountLoginButtons } from "@/lib/loginSlot";
import { handleSsoReturn } from "@/lib/ssoReturn";

import "./index.css";

// The login page has no slot and the plug doesn't override any host component
// (see loginSlot.tsx), so this runs when care_fe loads the plug.
handleSsoReturn();
mountLoginButtons();

const manifest = {
  plugin: I18N_NAMESPACE,
  components: {
    UserProfileSections: lazy(() => import("@/components/LinkedAccounts")),
  },
} as const;

export default manifest;
