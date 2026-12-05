const fs = require('node:fs')
const { randomUUID } = require('node:crypto')

function writeAtomic(destination, bytes) {
  const temp = destination + '.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(temp, bytes, { flag: 'wx' })
    fs.renameSync(temp, destination)
  } finally {
    fs.rmSync(temp, { force: true })
  }
}

module.exports = { writeAtomic }
