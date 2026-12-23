import {AbsoluteFill, Easing, Interactive, interpolate, useCurrentFrame} from 'remotion';
import {HURUF, W} from '../tema';
import {LabelGudang} from './LabelGudang';

export const Pembuka: React.FC = () => {
	const frame = useCurrentFrame();
	return (
		<AbsoluteFill style={{backgroundColor: W.kertas}}>
			<Interactive.Div
				name="Judul SIPAKAT"
				style={{
					position: 'absolute',
					left: 160,
					top: 330,
					fontFamily: HURUF,
					fontSize: 168,
					fontWeight: 700,
					letterSpacing: 0,
					color: W.tinta,
					lineHeight: 1,
					opacity: interpolate(frame, [0, 18], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
					translate: interpolate(frame, [0, 24], ['0px 24px', '0px 0px'], {
						easing: Easing.out(Easing.cubic),
						extrapolateLeft: 'clamp',
						extrapolateRight: 'clamp',
					}),
				}}
			>
				SIPAKAT
			</Interactive.Div>
			<Interactive.Div
				name="Kepanjangan"
				style={{
					position: 'absolute',
					left: 164,
					top: 530,
					fontFamily: HURUF,
					fontSize: 48,
					fontWeight: 400,
					color: W.tinta,
					opacity: interpolate(frame, [14, 32], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
				}}
			>
				Sistem Pemantauan Alat Kebencanaan Terpadu
			</Interactive.Div>
			<Interactive.Div
				name="Garis aksen"
				style={{
					position: 'absolute',
					left: 164,
					top: 616,
					height: 6,
					width: 120,
					backgroundColor: W.aksen,
					scale: interpolate(frame, [24, 44], ['0 1', '1 1'], {
						easing: Easing.out(Easing.cubic),
						extrapolateLeft: 'clamp',
						extrapolateRight: 'clamp',
					}),
					transformOrigin: 'left center',
				}}
			/>
			<Interactive.Div
				name="Instansi"
				style={{
					position: 'absolute',
					left: 164,
					top: 650,
					fontFamily: HURUF,
					fontSize: 40,
					fontWeight: 600,
					color: W.tinta2,
					opacity: interpolate(frame, [14, 22], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
				}}
			>
				BPBD Kabupaten Banjar
			</Interactive.Div>
			<Interactive.Div
				name="Tag pembuka"
				style={{
					position: 'absolute',
					left: 164,
					top: 230,
					opacity: interpolate(frame, [36, 54], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
				}}
			>
				<LabelGudang tepi={W.tinta} tebal={2}>
					<div style={{padding: '8px 24px 8px 16px', fontFamily: HURUF, fontSize: 30, fontWeight: 600, color: W.tinta}}>
						Peta sebaran unit bantuan
					</div>
				</LabelGudang>
			</Interactive.Div>
		</AbsoluteFill>
	);
};
