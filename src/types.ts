// Mirrors care_fe 3.1's `LoginResponse` (src/types/auth/auth.ts).
export type JwtTokenObtainPair = { access: string; refresh: string };
export type MfaAuthenticationToken = { temp_token: string };
export type LoginResponse = JwtTokenObtainPair | MfaAuthenticationToken;

// The subset of care_fe 3.1's `UserRead` this plug reads.
export type UserRead = {
  id: string;
  username: string;
};

export type PluginMeta = Record<string, unknown> | undefined;

export type UserProfileSectionsProps = {
  user: UserRead;
  isOwnProfile: boolean;
  className?: string;
  __meta?: PluginMeta;
};

export type SsoProvider = { slug: string; name: string };

export type SsoIdentity = {
  id: string;
  provider: string;
  provider_name: string;
  linked_by: string;
  created_date: string;
  last_used_at: string | null;
};
