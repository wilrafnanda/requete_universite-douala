import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Send } from 'lucide-react';
import {
  type ConversationDTO,
  type MessageDTO,
  type UserDTO,
} from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { AppShell } from '../components/AppShell.tsx';
import {
  AvatarInitials,
  EmptyState,
  FormInput,
  FormTextarea,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../components/UiPrimitives.tsx';
import { formatDateTimeFr } from '../lib/format.ts';

export function MessagesPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [params, setParams] = useSearchParams();

  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [activeId, setActiveId] = useState<string | null>(params.get('conversation'));
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [directory, setDirectory] = useState<UserDTO[]>([]);
  const [replyBody, setReplyBody] = useState('');

  const [newOpen, setNewOpen] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newRecipientIds, setNewRecipientIds] = useState<string[]>([]);
  const [dirSearch, setDirSearch] = useState('');
  const [newBody, setNewBody] = useState('');

  const loadConversations = useCallback(async () => {
    try {
      const list = await apiClient.listConversations();
      setConversations(list);
      if (!activeId && list[0]) {
        setActiveId(list[0].id);
      }
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }, [activeId, notify]);

  const loadThread = useCallback(
    async (convId: string) => {
      try {
        const [msgs] = await Promise.all([
          apiClient.listMessages(convId),
          apiClient.markConversationRead(convId),
        ]);
        setMessages(msgs);
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)),
        );
      } catch (err) {
        notify((err as Error).message, 'error');
      }
    },
    [notify],
  );

  useEffect(() => {
    loadConversations();
    apiClient.listDirectory().then(setDirectory).catch(() => {});
  }, [loadConversations]);

  useEffect(() => {
    if (activeId) loadThread(activeId);
  }, [activeId, loadThread]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !replyBody.trim()) return;
    try {
      await apiClient.sendMessage(activeId, replyBody.trim());
      setReplyBody('');
      await loadThread(activeId);
      await loadConversations();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleCreateConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRecipientIds.length) {
      notify('Sélectionnez au moins un destinataire.', 'error');
      return;
    }
    try {
      const { id } = await apiClient.createConversation({
        subject: newSubject.trim(),
        participantIds: newRecipientIds,
        body: newBody.trim(),
      });
      setNewOpen(false);
      setNewSubject('');
      setNewBody('');
      setNewRecipientIds([]);
      setActiveId(id);
      setParams({ conversation: id });
      await loadConversations();
      notify('Conversation créée.', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const activeConv = conversations.find((c) => c.id === activeId);
  const directoryFiltered = directory.filter(
    (u) =>
      u.id !== user?.id &&
      (u.displayName.toLowerCase().includes(dirSearch.toLowerCase()) ||
        (u.entityName ?? '').toLowerCase().includes(dirSearch.toLowerCase())),
  );

  return (
    <AppShell breadcrumb="Messagerie interne">
      <PageHeader
        kicker="Communication interne"
        title="Messagerie interne"
        description="Échanges directs entre services, administrateurs, agents et enseignants."
        action={
          <PrimaryButton onClick={() => setNewOpen(true)}>
            <Plus className="w-4 h-4" />
            Nouveau message
          </PrimaryButton>
        }
      />

      {conversations.length === 0 ? (
        <EmptyState
          title="Aucune conversation"
          description="Démarrez une discussion avec un autre service ou un enseignant."
          action={<PrimaryButton onClick={() => setNewOpen(true)}>Nouveau message</PrimaryButton>}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 surface-card overflow-hidden min-h-[540px]">
          {/* List */}
          <div className="border-b lg:border-b-0 lg:border-r border-[#E2E8F0] divide-y divide-[#EEF2F6] overflow-y-auto max-h-[620px] bg-[#F8FAFC]/40">
            {conversations.map((c) => {
              const others = c.participants.filter((p) => p.userId !== user?.id);
              const primaryName = others[0]?.displayName ?? c.subject;
              const active = activeId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setActiveId(c.id);
                    setParams({ conversation: c.id });
                  }}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-start gap-3 ${
                    active ? 'bg-white shadow-[inset_2px_0_0_#1D4ED8]' : 'hover:bg-white/80'
                  }`}
                >
                  <AvatarInitials name={primaryName} tone={active ? 'blue' : 'slate'} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`text-[13px] truncate ${
                          c.unreadCount > 0 ? 'font-semibold text-[#0F172A]' : 'font-medium text-[#0F172A]'
                        }`}
                      >
                        {c.subject}
                      </p>
                      {c.unreadCount > 0 && (
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-[#1D4ED8] shrink-0">
                          {c.unreadCount}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#64748B] truncate mt-0.5">
                      {others.map((p) => p.displayName).join(', ')}
                    </p>
                    {c.lastMessage && (
                      <p className="text-xs text-[#475569] truncate mt-1">{c.lastMessage.body}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Thread */}
          <div className="lg:col-span-2 flex flex-col bg-white">
            {activeConv ? (
              <>
                <div className="px-6 py-4 border-b border-[#E2E8F0]">
                  <h2 className="font-display text-base font-semibold text-[#0F172A]">
                    {activeConv.subject}
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {activeConv.participants.map((p) => p.displayName).join(' · ')}
                    {activeConv.requestId && (
                      <>
                        {' · '}
                        <Link
                          to={`/requests/${activeConv.requestId}`}
                          className="font-mono font-medium text-[#1D4ED8] hover:underline"
                        >
                          {activeConv.requestReference}
                        </Link>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 max-h-[440px] bg-[#F8FAFC]/30">
                  {messages.map((m) => {
                    const isMine = m.senderId === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex items-start gap-2.5 ${isMine ? 'flex-row-reverse' : ''}`}
                      >
                        <AvatarInitials name={m.senderName} tone={isMine ? 'blue' : 'slate'} size="xs" />
                        <div
                          className={`px-4 py-3 rounded-lg border text-sm max-w-lg ${
                            isMine
                              ? 'bg-[#EFF6FF] border-[#BFDBFE]'
                              : 'bg-white border-[#E2E8F0]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-4 text-xs text-[#64748B] mb-1">
                            <span className="font-semibold text-[#0F172A]">{m.senderName}</span>
                            <span className="font-mono text-[11px] tabular-nums">
                              {formatDateTimeFr(m.createdAt)}
                            </span>
                          </div>
                          <p className="text-[#334155] whitespace-pre-wrap leading-relaxed">{m.body}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={handleSendReply} className="p-4 border-t border-[#E2E8F0] bg-white flex gap-2">
                  <FormInput
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Écrire une réponse…"
                    required
                  />
                  <PrimaryButton type="submit">
                    <Send className="w-4 h-4" />
                    Envoyer
                  </PrimaryButton>
                </form>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center p-8 text-sm text-[#64748B]">
                Sélectionnez une conversation.
              </div>
            )}
          </div>
        </div>
      )}

      <Modal
        open={newOpen}
        title="Nouvelle conversation interne"
        onClose={() => setNewOpen(false)}
      >
        <form onSubmit={handleCreateConversation} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1">Objet</label>
            <FormInput
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1">
              Destinataires ({newRecipientIds.length} sélectionné{newRecipientIds.length > 1 ? 's' : ''})
            </label>
            <FormInput
              value={dirSearch}
              onChange={(e) => setDirSearch(e.target.value)}
              placeholder="Filtrer l’annuaire interne…"
              className="mb-2"
            />
            <div className="max-h-40 overflow-y-auto border border-[#E2E8F0] rounded-md divide-y divide-[#F1F5F9]">
              {directoryFiltered.map((u) => {
                const checked = newRecipientIds.includes(u.id);
                return (
                  <label
                    key={u.id}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setNewRecipientIds((prev) =>
                          checked ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                        )
                      }
                    />
                    <span className="font-medium text-[#0F172A]">{u.displayName}</span>
                    <span className="text-[#64748B]">· {u.entityName}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1">Message</label>
            <FormTextarea
              rows={3}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setNewOpen(false)}>
              Annuler
            </SecondaryButton>
            <PrimaryButton type="submit">Envoyer</PrimaryButton>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
