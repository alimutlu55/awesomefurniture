/** Explicit dependencies consumed by ./sections.js. */
export interface BindSecMinusPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../furniture/application/commands/design-commands.js').createDesignCommands>, 'changeSections'>>;
}

export interface BindSecPlusPorts {
readonly dom: ReturnType<typeof import('../../../kit/presentation/editor-dom.js').createEditorDom>;
readonly commands: Readonly<Pick<ReturnType<typeof import('../../../furniture/application/commands/design-commands.js').createDesignCommands>, 'changeSections'>>;
}
