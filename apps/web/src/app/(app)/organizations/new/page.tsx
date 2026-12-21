import { CreateOrganizationForm } from './sections/create-organization-form';

export default function NewOrganizationPage() {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6">
      <div>
        <span className="eyebrow">A home for your team</span>
        <h1 className="text-2xl font-semibold">Create an organization</h1>
        <p className="page-description">
          We’ll create a default workspace automatically. You can invite your team after setup;
          memberships and roles belong to the organization.
        </p>
      </div>
      <CreateOrganizationForm />
    </div>
  );
}
