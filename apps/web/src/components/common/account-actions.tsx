import { UserRound } from 'lucide-react';

export function AccountActions() {
  return (
    <form action="/api/session/logout" method="post">
      <button className="portal-button secondary" type="submit">
        <UserRound size={16} />
        Sign out of KakeiBuddy
      </button>
    </form>
  );
}
