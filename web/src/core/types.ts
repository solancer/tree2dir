export type NodeType = 'directory' | 'file';

export interface TreeNode {
  id: string;
  type: NodeType;
  name: string;
  children?: TreeNode[];
}

export interface ValidationIssue {
  level: 'error' | 'warning';
  code: string;
  path: string;
  message: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export interface TreeStats {
  directories: number;
  files: number;
  maxDepth: number;
  emptyDirectories: number;
}

export interface ParsedTree {
  baseFolder: string | null;
  nodes: TreeNode[];
  validation: ValidationResult;
  stats: TreeStats;
}

export interface ProjectTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  tree: string;
}

export type ScriptFormat = 'bash' | 'powershell' | 'cli';
export type PreviewTab = 'tree' | 'ascii' | 'script' | 'json';
