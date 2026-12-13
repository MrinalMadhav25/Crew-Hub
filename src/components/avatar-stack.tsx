import { UserAvatar } from "@/components/user-avatar";

type StackUser = { id: string; name: string | null; email: string; image: string | null };

/** Overlapping avatars with a "+N" bubble for the remainder. Decorative: pair it with a text count. */
export function AvatarStack({ users, total, max = 5 }: { users: StackUser[]; total: number; max?: number }) {
  const shown = users.slice(0, max);
  const rest = total - shown.length;
  return (
    <div className="flex -space-x-1.5" aria-hidden>
      {shown.map((u) => (
        <UserAvatar key={u.id} user={u} className="ring-card size-7 ring-2" />
      ))}
      {rest > 0 && (
        <span className="bg-muted text-muted-foreground ring-card flex size-7 items-center justify-center rounded-full text-[0.625rem] font-medium ring-2">
          +{rest}
        </span>
      )}
    </div>
  );
}
