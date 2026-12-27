import type { CrmCampaign, CrmVoucher } from './crmApi'

/** Generates a real, typography-led 1080×1350 PNG from an authorized draft. */
export async function downloadCrmFlyer(
  campaign: CrmCampaign,
  voucher: CrmVoucher,
  validity: string,
) {
  if (
    voucher.status !== 'active' ||
    voucher.id !== campaign.voucherId ||
    voucher.tutorId !== campaign.tutorId
  )
    throw Error('Voucher indisponível para esta campanha.')
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('O navegador não permite gerar a imagem.')
  ctx.fillStyle = '#0d3732'
  ctx.fillRect(0, 0, 1080, 1350)
  ctx.fillStyle = '#f1f2e9'
  ctx.fillRect(48, 48, 984, 1254)
  const draw = (
    value: string,
    y: number,
    size: number,
    weight = '500',
    color = '#203c33',
    maxWidth = 880,
  ) => {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`
    ctx.fillStyle = color
    ctx.fillText(value, 94, y, maxWidth)
  }
  const wrap = (
    value: string,
    y: number,
    size: number,
    lines: number,
    weight = '500',
    color = '#203c33',
  ) => {
    for (let fontSize = size; fontSize >= 20; fontSize -= 2) {
      ctx.font = `${weight} ${fontSize}px system-ui, sans-serif`
      const rows: string[] = []
      let line = ''
      for (const word of value.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word
        if (line && ctx.measureText(next).width > 880) {
          rows.push(line)
          line = word
        } else line = next
      }
      if (line) rows.push(line)
      if (rows.length <= lines) {
        rows.forEach((row, index) =>
          draw(row, y + index * Math.ceil(fontSize * 1.15), fontSize, weight, color),
        )
        return
      }
    }
    throw Error('O texto é longo para esta prancha. Use a opção copiar conteúdo.')
  }
  draw('Meu Bichu', 130, 39, '700')
  ctx.fillStyle = '#bfcfc1'
  ctx.fillRect(94, 158, 872, 2)
  wrap(campaign.title, 240, 48, 3, '700')
  wrap(
    `Para ${campaign.tutorName}${campaign.petNames.length ? ` e ${campaign.petNames.join(', ')}` : ''}`,
    430,
    34,
    3,
  )
  ctx.fillStyle = '#124f43'
  ctx.fillRect(78, 550, 924, 350)
  draw(`${voucher.discountPercent}%`, 720, 154, '800', '#f9faef', 850)
  draw('de desconto', 790, 38, '600', '#d7e9dc', 850)
  // Long product names are rendered below the discount with bounded wrapping.
  wrap(
    voucher.targetItem ? `Exclusivo para: ${voucher.targetItem}` : 'Válido para a compra inteira',
    950,
    29,
    4,
    '600',
  )
  draw(`Válido até ${validity}`, 1100, 32, '600')
  draw('Código do voucher', 1160, 24, '500', '#527168')
  draw(voucher.id, 1210, 33, '600')
  draw('Oferta pessoal · uso único', 1270, 25, '500', '#527168')
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error('Não foi possível gerar o PNG.'))),
      'image/png',
    ),
  )
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `meu-bichu-flyer-${campaign.id.slice(0, 8)}.png`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
