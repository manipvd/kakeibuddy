import { Card } from '@kbuddy/ui-web';
import { AccountActions } from '../../../../components/common/account-actions';

export function SecuritySection() {
  return (
    <Card>
      <h2 className="text-lg font-semibold">Security & appearance</h2>
      <p className="page-description">
        Password and sign-in security are managed by your identity provider. Use the theme control
        in the header to change this browser’s Portal appearance.
      </p>
      <div className="mt-5">
        <AccountActions />
      </div>
    </Card>
  );
}
