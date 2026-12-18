// Every puzzle shard, bundled into one file of its own. Only ever import this
// dynamically (see loadPuzzles): a static import would put the ~9 MB of data
// back into the main bundle.
export default import.meta.glob('../data/puzzles/*.json', { eager: true, import: 'default' })
