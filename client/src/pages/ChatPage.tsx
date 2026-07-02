import { useChat } from '../context/ChatContext';
import ChatList from '../components/ChatList';
import ConversationView from '../components/ConversationView';
import { ChatBubbleIcon } from '../components/Icons';

/**
 * Main screen. Desktop: sidebar + conversation side by side.
 * Mobile: one panel at a time (list <-> conversation).
 */
export default function ChatPage() {
  const { conversations, activeId, setActiveId } = useChat();
  const active = conversations.find((c) => c._id === activeId) ?? null;

  return (
    <div className="flex h-full overflow-hidden">
      {/* Sidebar */}
      <aside
        className={`w-full shrink-0 border-r border-hairline dark:border-hairline-dark md:block md:w-96 ${
          active ? 'hidden' : 'block'
        }`}
      >
        <ChatList />
      </aside>

      {/* Conversation */}
      <main className={`min-w-0 flex-1 ${active ? 'block' : 'hidden md:block'}`}>
        {active ? (
          <ConversationView conversation={active} onBack={() => setActiveId(null)} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 bg-panel text-gray-400 dark:bg-surface-dark">
            <ChatBubbleIcon className="h-16 w-16 opacity-20" />
            <p className="text-sm">Select a chat to start messaging</p>
          </div>
        )}
      </main>
    </div>
  );
}
