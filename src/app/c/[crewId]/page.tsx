import { redirect } from "next/navigation";
import { crewPath } from "@/lib/utils";

export default async function CrewHome({ params }: { params: Promise<{ crewId: string }> }) {
  const { crewId } = await params;
  redirect(crewPath(crewId, "today"));
}
