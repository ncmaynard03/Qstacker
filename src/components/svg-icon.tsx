export type SvgIconName =
    | 'uparrow'
    | 'downarrow'
    | 'mergeup'
    | 'mergedown'
    | 'plus'
    | 'repick'
    | 'shuffle'
    | 'split'
    | 'drag'
    | 'settings';

export default function SvgIcon(props: { name: SvgIconName }) {
    const url = () => `url(${import.meta.env.BASE_URL}${props.name}.svg)`;
    return (
        <span
            class="svg-icon"
            aria-hidden="true"
            style={{'mask-image': url(), '-webkit-mask-image': url()}}
        />
    );
}
