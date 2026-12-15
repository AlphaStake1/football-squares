// When a write fails, continue in memory while the last durable snapshot is
// unchanged. A different tab may have since advanced a season or erased data.
// In that case its durable copy wins, including the already resolved draws.
export function profileStore(key, normalize) {
  let memory = null
  let snapshot
  let temporary = false
  function read() {
    try {
      const raw = localStorage.getItem(key)
      if (!temporary || raw !== snapshot) {
        memory = JSON.parse(raw)
        snapshot = raw
        temporary = false
      }
    } catch { /* Keep the last good state if storage is unavailable. */ }
    return normalize(memory)
  }
  function write(value) {
    const next = normalize(value)
    try {
      const current = localStorage.getItem(key)
      if (temporary && current !== snapshot) {
        read()
        return false
      }
      snapshot = current
      const raw = JSON.stringify(next)
      localStorage.setItem(key, raw)
      snapshot = raw
      memory = next
      temporary = false
      return true
    } catch {
      memory = next
      temporary = true
      return false
    }
  }
  return { read, write, temporary:()=>temporary, hasValue:()=>!!memory }
}
