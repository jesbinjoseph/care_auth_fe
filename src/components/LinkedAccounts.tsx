import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { LogIn, Unlink } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Button, Dialog, ROOT_CLASS } from "@/components/ui";
import { useTranslation } from "@/hooks/useTranslation";
import { ApiError, ssoApi } from "@/lib/api";
import type { SsoIdentity, UserProfileSectionsProps } from "@/types";

// The plug keeps its own cache so the host's cache resets don't touch it.
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

const IDENTITIES_KEY = ["care_auth", "identities"];
const PROVIDERS_KEY = ["care_auth", "providers"];

export default function LinkedAccounts(props: UserProfileSectionsProps) {
  if (!props.isOwnProfile) return null;
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <LinkedAccountsSection />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

/** Same structure as care_fe 3.1's UserProfileSection. */
function LinkedAccountsSection() {
  const { t } = useTranslation();
  const titleId = useId();
  const providers = useQuery({
    queryKey: PROVIDERS_KEY,
    queryFn: ssoApi.providers,
  });
  const identities = useQuery({
    queryKey: IDENTITIES_KEY,
    queryFn: ssoApi.identities,
  });

  // Nothing to show on deployments without single sign-on.
  if (providers.isLoading || identities.isLoading) return null;
  if (!providers.data?.length && !identities.data?.length) return null;

  return (
    <section className={`${ROOT_CLASS} cau-section`} data-testid="sso-accounts">
      <div className="cau-section-head">
        <div>
          <h3 id={titleId} className="cau-title">
            <LogIn aria-hidden />
            {t("single_sign_on")}
          </h3>
          <p className="cau-muted">{t("single_sign_on_note")}</p>
        </div>
      </div>
      <hr className="cau-separator" />
      <div role="region" aria-labelledby={titleId}>
        {identities.isError ? (
          <p className="cau-error">{t("accounts_load_error")}</p>
        ) : identities.data?.length ? (
          <ul className="cau-list" data-testid="sso-account-list">
            {identities.data.map((identity) => (
              <IdentityRow key={identity.id} identity={identity} />
            ))}
          </ul>
        ) : (
          <p className="cau-empty">{t("no_linked_accounts")}</p>
        )}
      </div>
    </section>
  );
}

function useFormatDate() {
  const { i18n } = useTranslation();
  return (value: string) =>
    new Intl.DateTimeFormat(i18n.language, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
}

function IdentityRow({ identity }: { identity: SsoIdentity }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const formatDate = useFormatDate();
  const [confirming, setConfirming] = useState(false);

  const unlink = useMutation({
    mutationFn: () => ssoApi.unlink(identity.id),
    onSuccess: () => {
      setConfirming(false);
      toast.success(t("account_unlinked"));
      client.invalidateQueries({ queryKey: IDENTITIES_KEY });
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError && error.status === 429
          ? t("error_too_many_attempts")
          : t("unlink_error"),
      ),
  });

  const meta = [
    identity.linked_by && t("linked_as", { value: identity.linked_by }),
    identity.last_used_at
      ? t("last_used_on", { date: formatDate(identity.last_used_at) })
      : t("never_used"),
  ].filter(Boolean);

  return (
    <li className="cau-row" data-testid="sso-account-row">
      <LogIn className="cau-row-icon" aria-hidden />
      <div className="cau-row-main">
        <div className="cau-row-name">{identity.provider_name}</div>
        <p className="cau-row-meta">{meta.join(" · ")}</p>
      </div>
      <div className="cau-row-actions">
        <Button
          variant="ghost"
          icon
          className="cau-btn--danger-text"
          aria-label={t("unlink_named", { name: identity.provider_name })}
          onClick={() => setConfirming(true)}
        >
          <Unlink aria-hidden />
        </Button>
      </div>
      <Dialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("unlink_title", { name: identity.provider_name })}
        description={t("unlink_description")}
      >
        <div className="cau-actions">
          <Button onClick={() => setConfirming(false)}>{t("cancel")}</Button>
          <Button
            variant="danger"
            loading={unlink.isPending}
            onClick={() => unlink.mutate()}
          >
            {t("unlink")}
          </Button>
        </div>
      </Dialog>
    </li>
  );
}
