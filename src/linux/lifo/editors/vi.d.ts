import type { CommandContext } from '../commands/types';

type ViContext = Pick<CommandContext, 'args' | 'cwd' | 'env' | 'stdout' | 'stderr' | 'vfs'> & {
  stdin: { read(): Promise<string | null> };
};

export default function vi(ctx: ViContext): Promise<number>;
