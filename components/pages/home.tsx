import React from "react";
import Navbar from "./Navbar";
import Footer from "./footer";
import { useUsers, useAllowedStatus } from "../../hooks/useQueries";
import { useCountdown } from "../../hooks/useCountdown";
import { useRegistrationForm } from "../../hooks/useRegistrationForm";
import { usePlayerManagement } from "../../hooks/usePlayerManagement";
import { useSiteSettings } from "../../hooks/useSiteSettings";
import { RegistrationForm } from "../registration/RegistrationForm";
import { PlayerList } from "../registration/PlayerList";
import { BanRulesTable } from "../registration/BanRulesTable";
import { BannedPlayersCard } from "../registration/BannedPlayersCard";
import { BanNotificationBanner } from "../registration/BanNotificationBanner";
import { AnnouncementBanner } from "../AnnouncementBanner";
import { RemovalDialog } from "../registration/dialogs/RemovalDialog";
import { EditNameDialog } from "../registration/dialogs/EditNameDialog";

const Home: React.FC = () => {
  const { data: registeredUsers = [], isLoading: loading, error: usersError } = useUsers();
  const { data: allowedData } = useAllowedStatus();
  const { data: settings } = useSiteSettings();

  const isSubmissionAllowed = (allowedData?.isAllowed ?? false) && !(settings?.registration_closed ?? false);

  const timeUntilNext = useCountdown();
  const registrationForm = useRegistrationForm();
  const playerManagement = usePlayerManagement();

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-primary)' }}>
      <Navbar />

      <main className="flex-1 pt-24 pb-8 px-4 md:px-8">
        <div className="max-w-6xl mx-auto">
          {/* Ban Notification */}
          <BanNotificationBanner />

          {/* Registration Closed Banner */}
          {settings?.registration_closed && (
            <div
              className="mb-6 p-4 rounded-lg border-2 border-red-500 text-center"
              style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
            >
              <p className="font-bold text-red-500 text-lg">Registration is currently closed for this cycle.</p>
              <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
                Check back later or contact an admin for more information.
              </p>
            </div>
          )}

          {/* Registration Form */}
          <RegistrationForm
            name={registrationForm.name}
            intra={registrationForm.intra}
            errors={registrationForm.errors}
            nameInputRef={registrationForm.nameInputRef as React.RefObject<HTMLInputElement>}
            intraInputRef={registrationForm.intraInputRef as React.RefObject<HTMLInputElement>}
            submitButtonRef={registrationForm.submitButtonRef as React.RefObject<HTMLButtonElement>}
            isSubmitting={registrationForm.isSubmitting}
            isAllowed={isSubmissionAllowed}
            timeUntilNext={timeUntilNext}
            loading={loading}
            onNameChange={registrationForm.handleNameChange}
            onIntraChange={registrationForm.handleIntraChange}
            onKeyDown={registrationForm.handleKeyDown}
            onSubmit={(e) => registrationForm.handleSubmit(e, isSubmissionAllowed)}
          />

          {/* Game Info Banner */}
          {settings && (
            <div
              className="mb-6 p-4 rounded-lg text-center text-sm"
              style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-secondary)' }}
            >
              Game at <strong style={{ color: 'var(--text-primary)' }}>{settings.game_time}</strong> &mdash;{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{settings.location}</strong>
            </div>
          )}

          {/* Ban Rules Table */}
          <BanRulesTable />

          {/* Player List */}
          <PlayerList
            users={registeredUsers}
            loading={loading}
            error={usersError}
            onRemove={playerManagement.initiateRemoval}
            onEditName={playerManagement.initiateEditName}
          />

          {/* Banned Players Card */}
          <BannedPlayersCard />
        </div>
      </main>

      <Footer />

      {/* Announcement Popup */}
      {settings?.announcement_active && settings.announcement_text && (
        <AnnouncementBanner text={settings.announcement_text} />
      )}

      {/* Dialogs */}
      <RemovalDialog
        isOpen={playerManagement.showRemoveDialog}
        targetIntra={playerManagement.targetIntra}
        removeReason={playerManagement.removeReason}
        users={registeredUsers}
        onReasonChange={playerManagement.setRemoveReason}
        onConfirm={playerManagement.handleSelfRemove}
        onCancel={playerManagement.closeRemovalDialog}
      />

      <EditNameDialog
        isOpen={playerManagement.showEditNameDialog}
        nameValue={playerManagement.editNameValue}
        isPending={playerManagement.isEditingName}
        onNameChange={playerManagement.setEditNameValue}
        onConfirm={playerManagement.handleEditName}
        onCancel={playerManagement.closeEditNameDialog}
      />
    </div>
  );
};

export default Home;
