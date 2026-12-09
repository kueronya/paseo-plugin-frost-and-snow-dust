import { mountComposerFrost } from "./client/web";

export default function contribute(): () => void {
  return mountComposerFrost();
}
