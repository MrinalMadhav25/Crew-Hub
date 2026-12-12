import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn, initials } from "@/lib/utils";

export function UserAvatar({
  user,
  className,
}: {
  user: { name: string | null; email: string; image: string | null };
  className?: string;
}) {
  return (
    <Avatar className={cn(className)}>
      {user.image && <AvatarImage src={user.image} alt="" />}
      <AvatarFallback>{initials(user.name, user.email)}</AvatarFallback>
    </Avatar>
  );
}
