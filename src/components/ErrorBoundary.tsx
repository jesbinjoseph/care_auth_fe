import { Component, type ReactNode } from "react";

/** Renders nothing if the plug's UI throws, so the host page keeps working. */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("care_auth_fe:", error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
