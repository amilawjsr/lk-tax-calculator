import { Lost } from "@/components/Trouble";
import { BASE_PATH } from "@/lib/site";

export default function NotFound() {
  return <Lost home={`${BASE_PATH}/`} />;
}
