// Komposisi PetaSebaran: pembuka, mendekat, titik, per kecamatan, penutup.
import {useMemo} from 'react';
import {AbsoluteFill, interpolate, Sequence, useCurrentFrame, useVideoConfig} from 'remotion';
import {urutkanTitik} from './data/ringkas';
import {PetaLatar} from './peta/PetaLatar';
import {Penanda} from './peta/Penanda';
import type {PropsPeta} from './skema';
import {W} from './tema';
import {ADEGAN, frameMunculTitik, PETA_TERLIHAT} from './waktu';
import {Pembuka} from './adegan/Pembuka';
import {KreditPeta, TagContoh} from './adegan/Lapisan';
import {BelumAdaTitik, KeteranganWilayah, PanelBatang, PanelHitung, Penutup} from './adegan/Teks';

const k = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// Area layar yang tidak boleh ditutup label titik.
const PENGHALANG = [
	{x: 1440, y: 120, w: 460, h: 640}, // panel penghitung
	{x: 1180, y: 24, w: 740, h: 100}, // tag data contoh
	{x: 1100, y: 1004, w: 820, h: 76}, // kredit peta (dua baris)
];

export const PetaSebaran: React.FC<PropsPeta> = (props) => {
	const frame = useCurrentFrame();
	const {width, height} = useVideoConfig();
	const titik = useMemo(() => urutkanTitik(props.titik), [props.titik]);
	const lokasi = useMemo(() => titik.map((t) => [t.lng, t.lat] as [number, number]), [titik]);
	const ada = titik.length > 0;
	const terlihat = titik.filter((_, i) => frame >= frameMunculTitik(i, titik.length));

	// Peta diredupkan di adegan per kecamatan, ditutup penuh di pembuka dan penutup.
	const tutup = Math.max(
		interpolate(frame, [112, 138], [1, 0], k),
		interpolate(frame, [1020, 1045], [0, 1], k),
	);
	const redup = ada ? interpolate(frame, [780, 800, 1020], [0, 0.62, 0.62], k) : 0;
	// Label tidak dipudarkan (pelat setengah tembus membuat batas terlihat di balik teks); hilang serentak.
	const opasitasLabel = frame < 772 ? 1 : 0;
	const petaTerlihat = frame >= PETA_TERLIHAT[0] && frame <= PETA_TERLIHAT[1];

	return (
		<AbsoluteFill style={{backgroundColor: W.kertas}}>
			<PetaLatar lokasi={lokasi}>
				{(proyeksi) =>
					frame >= ADEGAN.titik.mulai && ada ? (
						<Penanda
							titik={titik}
							proyeksi={proyeksi}
							opasitasLabel={opasitasLabel}
							penghalang={PENGHALANG}
							layar={{w: width, h: height}}
						/>
					) : null
				}
			</PetaLatar>
			<AbsoluteFill style={{backgroundColor: W.kertas, opacity: redup}} />

			<Sequence name="Mendekat" from={ADEGAN.mendekat.mulai} durationInFrames={ADEGAN.mendekat.durasi} layout="none">
				<KeteranganWilayah />
			</Sequence>
			<Sequence name="Titik" from={ADEGAN.titik.mulai} durationInFrames={ADEGAN.titik.durasi + ADEGAN.kecamatan.durasi} layout="none">
				{ada ? (
					<AbsoluteFill style={{opacity: interpolate(frame, [780, 800], [1, 0], k)}}>
						<PanelHitung terlihat={terlihat} />
					</AbsoluteFill>
				) : (
					<BelumAdaTitik />
				)}
			</Sequence>
			{ada ? (
				<Sequence name="Per kecamatan" from={ADEGAN.kecamatan.mulai} durationInFrames={ADEGAN.kecamatan.durasi} layout="none">
					<PanelBatang titik={titik} />
				</Sequence>
			) : null}

			<AbsoluteFill style={{backgroundColor: W.kertas, opacity: tutup}} />
			<Sequence name="Pembuka" from={ADEGAN.pembuka.mulai} durationInFrames={135} layout="none">
				<AbsoluteFill style={{opacity: interpolate(frame, [100, 112], [1, 0], k)}}>
					<Pembuka />
				</AbsoluteFill>
			</Sequence>
			<Sequence name="Penutup" from={ADEGAN.penutup.mulai} durationInFrames={ADEGAN.penutup.durasi} layout="none">
				<Penutup tanggal={props.tanggal_data} alamat={props.alamat_portal} contoh={props.contoh} titik={titik} />
			</Sequence>

			{petaTerlihat && tutup < 1 ? <KreditPeta opacity={1 - tutup} /> : null}
			{props.contoh ? <TagContoh /> : null}
		</AbsoluteFill>
	);
};
