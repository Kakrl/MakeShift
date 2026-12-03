import { redirect } from "next/navigation";

// Keeps old links working.
export default function Tutorial() {
  redirect("/?tutorial=1");
}
