import { mountComposerFrost, type FrostClient } from "./client/web";

export default function contribute(client: FrostClient): () => void {
  return mountComposerFrost(client);
}
