import type { ComponentProps } from "react";
import { useIsOnline } from "../hooks/use-is-online.ts";

/**
 * A button whose action needs the server. While reconnecting it is disabled and says so,
 * instead of letting the tap fail. It never queues the action for later: the screen only
 * shows a result the server has confirmed. Everything else is passed to a normal `<button>`.
 */
export function ServerButton({ disabled, children, ...rest }: ComponentProps<"button">) {
  const online = useIsOnline();

  return (
    <button {...rest} disabled={disabled || !online}>
      {online ? children : "Waiting for connection..."}
    </button>
  );
}
