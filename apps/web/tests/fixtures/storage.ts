import type { BucketName } from "@/lib/server/storage";

interface MockFile {
  bytes: Uint8Array;
  mimeType: string;
}

export class MockStorage {
  private buckets: Map<string, Map<string, MockFile>> = new Map();
  private signedUrlCounter = 0;

  constructor() {
    const bucketNames: BucketName[] = ["resumes", "candidate-photos", "certificates", "national-ids", "videos"];
    for (const name of bucketNames) {
      this.buckets.set(name, new Map());
    }
  }

  async upload(bucket: BucketName, key: string, bytes: Buffer | Uint8Array, mimeType: string): Promise<{ storageKey: string }> {
    const store = this.buckets.get(bucket);
    if (!store) throw new Error(`Unknown bucket: ${bucket}`);
    if (store.has(key)) throw new Error(`Key already exists: ${key}`);
    store.set(key, { bytes: new Uint8Array(bytes), mimeType });
    return { storageKey: key };
  }

  async createSignedUrl(bucket: BucketName, key: string, _expiresInSeconds: number = 3600): Promise<string> {
    const store = this.buckets.get(bucket);
    if (!store) throw new Error(`Unknown bucket: ${bucket}`);
    if (!store.has(key)) throw new Error(`Key not found: ${key}`);
    this.signedUrlCounter++;
    return `https://mock-supabase.storage/${bucket}/${key}?token=signed-${this.signedUrlCounter}`;
  }

  async delete(bucket: BucketName, key: string): Promise<void> {
    const store = this.buckets.get(bucket);
    if (!store) throw new Error(`Unknown bucket: ${bucket}`);
    store.delete(key);
  }

  has(bucket: BucketName, key: string): boolean {
    return this.buckets.get(bucket)?.has(key) ?? false;
  }

  get(bucket: BucketName, key: string): MockFile | undefined {
    return this.buckets.get(bucket)?.get(key);
  }

  reset(): void {
    for (const store of this.buckets.values()) {
      store.clear();
    }
    this.signedUrlCounter = 0;
  }
}

export function createMockStorage(): MockStorage {
  return new MockStorage();
}