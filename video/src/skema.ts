import {z} from 'zod';

// Bentuk persis keluaran publikDataPeta() di portal.
export const skemaTitik = z.object({
	nama_lokasi: z.string(),
	jenis_lokasi: z.string(),
	kecamatan: z.string(),
	lat: z.number().min(-90).max(90),
	lng: z.number().min(-180).max(180),
	total_unit: z.number().int().nonnegative(),
});

export const skemaPeta = z.object({
	contoh: z.boolean(),
	tanggal_data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format yyyy-MM-dd'),
	alamat_portal: z.string(),
	// Ikut dikirim portal, tetapi tidak ditampilkan di video.
	status_siaga: z.string().optional(),
	titik: z.array(skemaTitik),
});

export type PropsPeta = z.infer<typeof skemaPeta>;
